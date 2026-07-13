<?php
	include_once("../connections/connection.php");	
	
	$class = $_POST['class'];
	
	
	if($class =='')
	{
		header("Location: stud_list1.php"); exit;
	}
	
		// get level from class table
		$clsqu = mysql_query("SELECT levelid, deptid, class from schoolinfo.class WHERE cid = '$class'");
		$rwlcs = mysql_fetch_array($clsqu);
		$cls_level = $rwlcs['levelid'];
		$cls_dept = $rwlcs['deptid'];
		$cls_class = $rwlcs['class'];
		
	$listquery = mysql_query("SELECT id, code, subject_name from schoolinfo.subject
								WHERE levelid = '$cls_level' and optional =0 and deptid = '$cls_dept'");
?>


<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title> Assessment</title>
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
   
                                                <td width="79%" class="main_content">
                                                	
                                                    
                                                    <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                                    		<tr class="me1">
                                                    		  <td class="ui-corner-top" colspan="3" style="padding:1%;"><span class="ui-corner-top" style="padding:1%;">ADD MOCK SUBJECTS</span></td> </tr>
                                                            <tr>
                                                              <td colspan="3" style="color:#09C; font-weight:bold;">
                             Subject for <?php
                                         	echo " ".$cls_class;
										  ?></td> </tr>                                                       
      <form name="frm" action="set_mork3.php" method="post">
      	  <tr style="background-color:#336; color:#EEE; font-weight:bold; font-size:18px">
        <td width="11%">No.</td> 
        <td width="20%">Code</td> 
        <td width="69%"> Subject Name
        <input type="hidden" name="class" value="<?php  echo $class;?>" />
        </td>
        </tr>
	  <?php
	  	$num = 1;
	  	while($rowlist = mysql_fetch_array($listquery))
		{
			if($num%2 ==1)
			{	
	  ?>
      <tr style="background-color:#DDD">
        <td><?php  echo $num;?></td> 
        <td> <?php echo $rowlist['code']; ?>
        	<input type="hidden" name="code[]" value="<?php echo $rowlist['code']; ?>" />
         </td> 
        <td>  <?php echo $rowlist['subject_name']; ?></td>
        </tr>
         <?php
			}
			if($num%2 ==0)
			{	
	  ?>
      <tr style="background-color:#AAA">
        <td><?php  echo $num;?></td> 
        <td> <?php echo $rowlist['code']; ?>
        	<input type="hidden" name="code[]" value="<?php echo $rowlist['code']; ?>" />
         </td> 
        <td>  <?php echo $rowlist['subject_name']; ?></td>
        </tr>
         <?php
			}
		 	$num ++;
		}
		 ?>
          
   
                                    <tr id='bgg'>
                                                              <td></td> <td><input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td> 
                                                              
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