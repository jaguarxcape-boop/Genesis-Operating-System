<?php
	include_once("../connections/connection.php");
	
	session_start();
	
	$lg_id =   $_SESSION['userid'];
	$lg_name =   $_SESSION['username'];
	if($lg_id=='')
	{
		header("Location: ../../index.php");exit;	
	}
	
	
	//get current session
	$qu_ses = mysql_query("SELECT session from schoolassess.current_session") or die(mysql_error());
	$sess = mysql_fetch_array($qu_ses);
	$gt_sess = $sess['session'];
	$yr = substr($gt_sess,0,4);
	$trm = substr($gt_sess,4,1);
	
	
	
?>


<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Assessment</title>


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
                                                    
                                               		  <tr class="me">
                                               		    <td class="ui-corner-top" colspan="3" style="padding:1%;">STUDENT'S CONDUCT AND PROMOTION PAGE</td> </tr>
      <form  action="../reports/report_sheet_p.php" method="post">
                                                      <tr>
                                                        <td colspan="3" style="color:#09C; font-weight:bold;">Please Select Class </td> 
                                                </tr>
     
          
       		                                                
        <tr>
          <td >
          Class
          </td>
          <td >
          <input type="hidden" name="term" value="<?php echo $trm; ?>" />
          <input type="hidden" name="year" value="<?php echo $yr; ?>" />
          <input type="hidden" name="sess" value="<?php echo $gt_sess;  ?>" />
          <select name="class" required = "required">
          
         <option value=""> --- Select Class ---</option>
        <?php
			
	$classquery= mysql_query("SELECT t1.cid, t1.staffid, t2.class from schoolinfo.teacher_class as t1
							left join schoolinfo.system_user as t3 on t3.staffid = t1.staffid
							left join schoolinfo.class as t2 on t2.cid = t1.cid
							WHERE  userid = '$lg_id' and session = '$gt_sess'") or die(mysql_error());
												
					while($classrow = mysql_fetch_array($classquery))
					{
			?>
            <option value="<?php  echo $classrow['cid']; ?>"> <?php  echo $classrow['class']; ?></option>
            <?php
			
					}
			?>
       </select>
       
        &nbsp;&nbsp;&nbsp;
       Male <input type='radio' checked="checked" value="M" name="sex"/> 
         Female<input type='radio' value="F" sex name="sex"/>
         
          Classified Class:
     <select name="classgt1" >
       <option value=""> --- Classified Class ---</option>
       <?php
			
					$classquery= mysql_query("SELECT t1.cfid, t1.staffid, t2.clfd from schoolinfo.teacher_class as t1
							left join schoolinfo.system_user as t3 on t3.staffid = t1.staffid
							left join schoolinfo.classified_cls as t2 on t2.cfid = t1.cfid
							WHERE  userid = '$lg_id' and t1.session = '$gt_sess'");
												
					while($classrow = mysql_fetch_array($classquery))
					{
			?>
       <option value="<?php  echo $classrow['cfid']; ?>">
         <?php  echo $classrow['clfd']; ?>
         </option>
       <?php
			
					}
			?>
     </select>
       </td>
          <td >&nbsp;</td> 
          </tr>
         
          
   
                 <tr id='bgg'>
                          <td width="16%">
                          
                          </td> <td><input type="submit" name="send" id="send" value="Send" /></td> 
                                                        <td></td></tr>
 </form>                  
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