<?php
include_once("../connections/connection.php");	
	
	// ge level from database
	$queylevel = mysql_query("SELECT levelid, level from schoolinfo.level");

       		
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Admission</title>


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
                                        
                                        	
       
                                                
                                                
                                                <td class="main_content">
                                                	
                                                    
                                                    <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                                    		<tr class="me">
                                                    		  <td class="ui-corner-top" colspan="3" style="padding:1%;">ADD DEARTMENTS IN THE SCHOOL</td> </tr>
                                                            <tr>
                                                              <td colspan="3" >
       <?php
	   
	   if (isset($_POST['send']))
			{
				// get form variables
				$deptid = $_POST['deptid'];
				$name = $_POST['dept_name'];
				$type = $_POST['type'];
				$level = $_POST['level'];
				
				echo "<div style='color:red; font-weight:bold;'> ";
				PreventEmpty($name, $type);
				PreventDuplication($name);
				echo "<div>";
				$query = mysql_query("insert into schoolinfo.department
									(deptid, dept_name, type, levelid)
									values('$deptid','$name','$type','$level')");
									
				echo "<div style='color:#09C; font-weight:bold;'>   Department entered successfully </div>";
			}
			
			
			function PreventEmpty($dpt, $dptype)
			{
				if(($dpt == '') || ($dptype ==''))
				{
					echo "Fields marked * are mandatory. Please make sure you fill all those fields before submiting."; exit;
				}
			}
			
			function PreventDuplication($dept_name)
			{
				$query = mysql_query("SELECT deptid, dept_name from schoolinfo.department
										WHERE dept_name = '$dept_name'");
				$row = mysql_fetch_array($query);
				$name = $row['dept_name'];
				$id = $row['deptid'];
				
				if(mysql_num_rows($query) == 1)
				{
					echo "Department name " . $name . " with id " . $id . " already exists in the database";exit;
				}
			}
       
       
	
	function getDeptNo()
	{
		$rs ="SELECT max(deptid) as id from schoolinfo.department";
		$qu = mysql_query($rs) or die(mysql_error());
		$rows =mysql_fetch_array($qu);
		$rw = trim($rows['id']);
		
		if($rw =='')
		{
			$id = "10"; 
		}
		else
		{
			$id = $rw + 10;
		 
		}
		echo $id;	
	}
	

	   ?>
                                                              
                                                              </td> </tr>
                                                            
           <form name="frm" action="" method="post">                                                 
      <tr>
       <td class="gred">Department No.</td> 
       <td colspan="2">
       <input type='text' name="deptid" size="15" required= "required"  value="<?php  getDeptNo(); ?>" disabled="disabled" id="disabled"/></td>
         <input type='hidden' name="deptid" size="15" required= "required"  value="<?php  getDeptNo(); ?>"/></td> 
       </tr> 
                                                         
        <tr>
          <td class="gred">Department Name
            <div style="color:#F00; float:right; font-size:16px" >* </div>
            </td> <td>
              <input type='text' name="dept_name" size="50" required= "required"/>
            </td> <td style="color:#F00;">**Error</td></tr>
            
             <tr>
     		<td class="gred">Level
              <div style="color:#F00; float:right; font-size:16px" >* </div>
            </td> <td colspan="2">
            <select name="level" required ='required'>
            	<option value=""> -- Select Level --  </option>
             <?php
			 	while($rowlevel = mysql_fetch_array($queylevel))
				{
					
			 ?>
                <option value="<?php  echo $rowlevel['levelid'];?>"><?php  echo $rowlevel['level'];?> </option>
            <?php
				}
			?>   
            </select>
            </td></tr>
            
       <tr>
     		<td class="gred">Type
              <div style="color:#F00; float:right; font-size:16px" >* </div>
            </td> <td colspan="2">
            <select name="type" required ='required'>
            	<option value=""> -- Select Type --  </option>
                <option value="ACADEMIC"> ACADEMIC </option>
                <option value="NONACADEMIC"> NONACADEMIC </option>
            </select>
            </td></tr>
                                                            <tr id='bgg'><td></td> <td></td> <td><input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td></tr>
       </form>        
       
       
       <tr> 
       
       <td colspan="3">
       
       
       </td>
       </tr>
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