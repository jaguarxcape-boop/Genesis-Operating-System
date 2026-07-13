<?php
include_once("../connections/connection.php");
	$level = $_POST['class'];
	$sess = $_POST['session'];
	
	$get_level = mysql_query("SELECT cid, class from schoolinfo.class WHERE cid = '$level'");
	$fetch_level = mysql_fetch_assoc($get_level);


?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - KG Items</title>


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
                                               		    <td class="ui-corner-top" colspan="3" style="padding:1%;"><span class="ui-corner-top" style="padding:1%;">CREATE KG ITEMS SUPPLIED BY PARENTS</span></td> 
                                       		    </tr>
                                                      <tr>
                                                        <td colspan="3" style="color:#09C; font-weight:bold;">Are you sure you want to create  <?php echo $fetch_level['class']. " Items for the session " . $sess;  ?></td> 
                                                </tr>
     
      <form name="frm" action="" method="post">
         <tr> 
         	<td>
         	<input type="hidden" name="class" value="<?php echo $level; ?>" />
            <input type="hidden" name="session" value="<?php echo $sess; ?>" />
           
         </td>
         <td>   <input type="submit" name="send" value="Yes"  id="send" />
         		<input type="submit" name="no" value="No"  id="send" /></td>
         <td> </td>
         </tr>
          
   </form>
                                    <tr id='bgg'>
                                      
                                      
                                      
                                      
                                      <td width="16%"></td> <td>
         <?php
		 if (isset($_POST['send']))
		 {
		 				
			//get form variables
			
			$level = $_POST['class'];
		 	$csession = $_POST['session'];
		 	
			
			$query_s = mysql_query("SELECT concat(lname, ' ', fname, ' ', IFNULL(mname, ' ')) as name, regno,
								t1.studid from schoolacc.student_fees_list as t1
								left JOIN schoolinfo.student_tb as t2 on t1.studid = t2.studid
								WHERE  t1.cid = '$level' and session ='$csession' and transfere =0 and dead =0 
								and completed =0
								order by lname, fname");
									
		while($qqt = mysql_fetch_array($query_s))
		{
			$instud = $qqt['studid'];
			//echo $insub . "  ". $instud;
	// insert students into assessment table
		$query_p_duplication = mysql_query("SELECT * from schoolinfo.kg_items 
										WHERE studid = '$instud' and session = '$csession'");
		if(mysql_num_rows($query_p_duplication) == 1)
		{
			echo "Student with id " . $instud . " items has already been added";
		}
		else
		{
	
	$quassessment = mysql_query("insert into schoolinfo.kg_items
								(studid, session,cid)
								values('$instud','$csession','$level')") or die(mysql_error());
		}
		}		
		 }
		 
		 
		 ?>
                                      
                                     
                                      </td> 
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