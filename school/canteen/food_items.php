<?php
include_once("../connections/connection.php");	

		
		// get all materials entered into the database 


?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Food Items</title>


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
                                                    		  <td class="ui-corner-top" colspan="3" style="padding:1%;"> FOOD ITEMS SOLD IN THE SCHOOL</td> 
                                               		  </tr>
                                                            <tr>
                                                              <td colspan="3" style="color:#09C; font-weight:bold;">
        <?php
					
			
			
			if(isset($_POST['send']))
			{
			 // get variables 
			 
			 $subject = $_POST['subject'];	
			 $type= $_POST['type'];	
		
				// prevent duplication
				preventDuplication($subject);
				
				// insert into database
				$query_subject = mysql_query("insert into schoolmt.food_items  
								(item, typid)
								values('$subject', '$type')") or die(mysql_error());
						
				
				echo "<div style='color:#09C; font-weight:bold;'>   material ". $subject. " added successfully </div>";
			}
			
			
			function preventDuplication( $name)
			{
				$qugetDuplicate = mysql_query("SELECT fid, item from schoolmt.food_items   
											WHERE item = '$name'");	
				if(mysql_num_rows($qugetDuplicate) ==1)
				{
					echo "<div style='color:red; font-weight:bold;'> ";
					echo  $name ." already exists in the datbase." ;exit;
					echo "<div>";
				}
			}
			
			
			$get_subject = mysql_query("SELECT fid, item, t2.type_name  from schoolmt.food_items  as t1
										left join schoolmt.food_type as t2 on t2.typid = t1.typid
										order by type_name, item ");
				
				
		?>
                                                              
                                                              </td> </tr>
                                                            
           <form name="frm" action="" method="post"> 
                                                         
        <tr>
          <td width="20%" class="gred">Name of Foodl Items
            <div style="color:#F00; float:right; font-size:16px" >* </div>
            </td> <td width="59%">
              <input type='text' name="subject" size="50" required= "required"/>
            </td> <td width="21%" style="color:#F00;">&nbsp;</td></tr>
                                                            <tr>
                                                              <td  class="gred">Item  Type
                                                              
                                                                <div style="color:#F00; float:right; font-size:16px" >* </div>
                                                              </td>
                                                              <td><span class="gred">
                                                                <select name="type" required = "required">
                                                                  <option value=""> --- Select Type ---</option>
                                                                  <?php
			
					$classquery= mysql_query("SELECT typid, type_name from schoolmt.food_type
												order by type_name");
												
					while($classrow = mysql_fetch_array($classquery))
					{
			?>
                                                                  <option value="<?php  echo $classrow['typid']; ?>">
                                                                    <?php  echo $classrow['type_name']; ?>
                                                                  </option>
                                                                  <?php
			
					}
			?>
                                                                </select>
                                                              </span></td>
                                                              <td></td>
                                                            </tr>
                                                            <tr id='bgg'><td></td> <td>
                                                            
                                                            <input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/>
                                                            </td> <td></td></tr>
         
       </form>        
       
       <tr> <td colspan="3"> 
       	<p> </p>
       </td></tr>
       
       
       <tr style="background-color:#336; color:#EEE; font-weight:bold; font-size:14px"> 
       	<td>  Code</td>
        <td>  Name of School Material</td>
        <td>Type</td>
        </tr>
       <?php
	   	while($rwsubject = mysql_fetch_array($get_subject))
		{
	   
	   ?>
       <tr>
     		  <td > <?php echo $rwsubject['fid']; ?>  </td>
               <td > <?php echo $rwsubject['item']; ?>  </td>
               <td >  <?php echo $rwsubject['type_name']; ?> </td>
                </tr>
       <?php
		}
	   ?>
     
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