<?php
	include_once("../connections/connection.php");
	
	session_start();
	
	$lg_id =   $_SESSION['userid'];
	$lg_name =   $_SESSION['username'];
	
	$sex = $_GET['sex'];
	if($lg_id=='')
	{
		header("Location: ../../index.php");exit;	
	}
	
	$qu_teacher = mysql_query("SELECT staffid from schoolinfo.system_user
							WHERE userid = '$lg_id'") or die(mysql_error());
	$teach_id = mysql_fetch_array($qu_teacher);
	$gt_teach_id = $teach_id['staffid'];
	
	
	//get current session
	$qu_ses = mysql_query("SELECT session, mk from schoolassess.mork_head") or die(mysql_error());
	$sess = mysql_fetch_array($qu_ses);
	$gt_sess = $sess['session'];
	$mk = $sess['mk'];
	
	$qu_tch_subect = mysql_query("SELECT t1.cid, t1.code, grp, t3.class, subject_name from
								schoolinfo.teacher_subject as t1
								left JOIN schoolinfo.subject as t2 on t2.code = t1.code
								left JOIN schoolinfo.class as t3 on t3.cid = t1.cid
								WHERE t1.session ='$gt_sess' and staffid = '$gt_teach_id'") or die(mysql_error());
	
	
?>


<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>Assessment</title>
<style type="text/css">
.me1 td{padding:1%; font-size:13px; font-weight:bold; color:#FFF; background-color:#0CC }
#footer_bottom,#header { background-color:#0CC; }
</style>

<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>

<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>




</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
		  
                    
                    
                  
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                	
                                		<tr>
                                        
                                        		
                                                
                              
   
                                          <td width="78%" class="main_content">
                                                	
                                                    
                                              <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                               		  <tr class="me1">
                                               		    <td class="ui-corner-top" colspan="3" style="padding:1%;">MOCK ENTRY SHEET FOR EACH SUBJECT</td> </tr>
                                                      <tr>
                                                        <td colspan="3" style="color:#09C; font-weight:bold;">Please Select Class and Subject</td> </tr>
     
          
        <?php
		
		while ($row_tch_subject = mysql_fetch_array($qu_tch_subect))
		{
			
			$cls = $row_tch_subject['cid'];
			$code = $row_tch_subject['code']; 
			
			
			?>                                                 
        <tr>
          <td colspan="3" >
          <?php echo "<a href='ent_mork3.php?class=$cls&session=$gt_sess&code=$code&sex=$sex&mk=$mk'>";
					echo $row_tch_subject['subject_name'] . " ----->> " . $row_tch_subject['class']. " ". " ---->> ".
					$sex . "<br/><br/>";
			
			 ?>
          </td> 
          </tr>
       <?php
		}
	   
	   ?>  
          
   
                                    <tr id='bgg'>
                                                              <td width="16%"></td> <td></td> 
                                                        <td></td></tr>
                   
                                              </table>
                                                
                                                
                                                
                                                
                                              
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                            </td>
                                                
                                                
                                                
                                                
                                            
                                        
                                        </tr>
                      </table>
                                
                                
                                
                                  
                               
          </div><!--ends main content -->
                    
                    
        
        			
                    
                    <div id="footer_top"></div>
                    
        
        
        </div>
<?php
	
	mysql_close($schoolcon);
	?>				
</body>
</html>